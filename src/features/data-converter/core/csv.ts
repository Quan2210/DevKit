import { DEFAULT_LOCALE, translate, type MessageKey } from "../../../i18n";
import { fail, ok, type Result, type ToolError } from "../../../lib/result";
import { positionAt } from "../../url-encoder/core/url";

export type Delimiter = "," | ";" | "\t" | "|";

const t = (key: MessageKey, params?: Record<string, string | number>) =>
  translate(DEFAULT_LOCALE, key, params);

/** RFC 4180 reader: quoted fields may hold the delimiter, quotes ("") and line breaks. */
export function parseCsvRows(input: string, delimiter: Delimiter): Result<string[][], ToolError> {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let i = 0;
  let atFieldStart = true;
  const endRow = () => {
    row.push(field);
    rows.push(row);
    row = [];
    field = "";
    atFieldStart = true;
  };
  while (i < text.length) {
    const char = text[i]!;
    if (char === '"' && atFieldStart) {
      const opened = i;
      i += 1;
      let closed = false;
      while (i < text.length) {
        if (text[i] === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          }
          closed = true;
          i += 1;
          break;
        }
        field += text[i];
        i += 1;
      }
      if (!closed) {
        return fail({
          kind: "validation",
          message: t("convert.errCsvQuote"),
          position: positionAt(text, opened),
        });
      }
      const next = text[i];
      if (next !== undefined && next !== delimiter && next !== "\n" && next !== "\r") {
        return fail({
          kind: "validation",
          message: t("convert.errCsvAfterQuote"),
          position: positionAt(text, i),
        });
      }
      atFieldStart = false;
    } else if (char === delimiter) {
      row.push(field);
      field = "";
      atFieldStart = true;
      i += 1;
    } else if (char === "\n" || char === "\r") {
      endRow();
      i += char === "\r" && text[i + 1] === "\n" ? 2 : 1;
    } else {
      field += char;
      atFieldStart = false;
      i += 1;
    }
  }
  // A final line break does not start another row; a final unterminated row does count.
  if (field !== "" || row.length > 0 || !atFieldStart) endRow();
  return ok(rows);
}

const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

export function inferValue(cell: string): unknown {
  if (cell === "true") return true;
  if (cell === "false") return false;
  if (cell === "null") return null;
  if (NUMBER.test(cell)) {
    const number = Number(cell);
    // Keep text that a number cannot hold exactly (long ids, 1.10 stays a number: only digits matter).
    if (Number.isFinite(number) && (!/^-?\d+$/.test(cell) || Number.isSafeInteger(number))) {
      return number;
    }
  }
  return cell;
}

export interface CsvReadOptions {
  delimiter: Delimiter;
  header: boolean;
  infer: boolean;
}

export function csvToValue(text: string, options: CsvReadOptions): Result<unknown, ToolError> {
  const parsed = parseCsvRows(text, options.delimiter);
  if (!parsed.ok) return parsed;
  const rows = parsed.value.filter((row) => !(row.length === 1 && row[0] === ""));
  const convert = (cell: string) => (options.infer ? inferValue(cell) : cell);
  if (!options.header) return ok(rows.map((row) => row.map(convert)));
  const [head, ...body] = rows;
  if (!head) return ok([]);
  const seen = new Set<string>();
  for (const name of head) {
    if (seen.has(name)) {
      return fail({ kind: "validation", message: t("convert.errCsvDuplicateHeader", { name }) });
    }
    seen.add(name);
  }
  const out: Array<Record<string, unknown>> = [];
  for (const [index, row] of body.entries()) {
    if (row.length !== head.length) {
      return fail({
        kind: "validation",
        message: t("convert.errCsvWidth", {
          row: index + 2,
          count: row.length,
          expected: head.length,
        }),
      });
    }
    const record: Record<string, unknown> = {};
    head.forEach((name, column) => {
      // defineProperty: a plain assignment to "__proto__" would change the prototype and lose the column.
      Object.defineProperty(record, name, {
        value: convert(row[column]!),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    });
    out.push(record);
  }
  return ok(out);
}

export interface CsvWriteOptions {
  delimiter: Delimiter;
  /** Join nested keys into `a.b` / `list.0` columns; otherwise nested values become JSON text. */
  flatten: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function flattenInto(
  out: Record<string, unknown>,
  prefix: string,
  value: unknown,
  flatten: boolean,
  state: { collided: boolean },
): void {
  if (flatten && (isRecord(value) || Array.isArray(value))) {
    const entries = Array.isArray(value)
      ? value.map((item, i) => [String(i), item] as const)
      : Object.entries(value);
    if (entries.length === 0) {
      out[prefix] = Array.isArray(value) ? "[]" : "{}";
      return;
    }
    for (const [key, item] of entries) {
      flattenInto(out, prefix === "" ? key : `${prefix}.${key}`, item, flatten, state);
    }
    return;
  }
  if (prefix in out) state.collided = true; // {"a.b":1,"a":{"b":2}} would both want the column a.b
  out[prefix] = value;
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function quoteCell(cell: string, delimiter: Delimiter): string {
  return cell.includes(delimiter) || /["\r\n]/.test(cell)
    ? `"${cell.replaceAll('"', '""')}"`
    : cell;
}

export interface CsvWriteResult {
  text: string;
  /** Rows that lack some of the columns, so those cells were left empty. */
  ragged: boolean;
  nested: boolean;
  /** Two different paths flattened to the same column name, so one value replaced the other. */
  collided?: boolean;
}

export function valueToCsv(
  value: unknown,
  options: CsvWriteOptions,
): Result<CsvWriteResult, ToolError> {
  const rows = Array.isArray(value) ? value : isRecord(value) ? [value] : null;
  const fail1 = () => fail<ToolError>({ kind: "validation", message: t("convert.errCsvShape") });
  if (!rows) return fail1();
  const lines: string[] = [];
  let ragged = false;
  let nested = false;
  const join = (cells: string[]) =>
    cells.map((c) => quoteCell(c, options.delimiter)).join(options.delimiter);

  if (rows.length > 0 && rows.every(Array.isArray)) {
    const widths = new Set((rows as unknown[][]).map((row) => row.length));
    for (const row of rows as unknown[][]) {
      if (row.some((cell) => typeof cell === "object" && cell !== null)) nested = true;
      lines.push(join(row.map(cellText)));
    }
    return ok({ text: lines.join("\r\n"), ragged: widths.size > 1, nested });
  }
  if (!rows.every(isRecord)) return fail1();

  nested = rows.some((row) =>
    Object.values(row as Record<string, unknown>).some(
      (item) => typeof item === "object" && item !== null,
    ),
  );
  const state = { collided: false };
  const flat = rows.map((row) => {
    // No prototype: a key named "__proto__" is then an ordinary column.
    const out: Record<string, unknown> = Object.create(null);
    for (const [key, item] of Object.entries(row))
      flattenInto(out, key, item, options.flatten, state);
    return out;
  });
  // A Set keeps first-seen order and makes the column search linear in the number of cells.
  const columnSet = new Set<string>();
  for (const row of flat) for (const key of Object.keys(row)) columnSet.add(key);
  const columns = [...columnSet];
  for (const row of flat) {
    if (Object.keys(row).length !== columns.length) ragged = true;
  }
  lines.push(join(columns));
  for (const row of flat) lines.push(join(columns.map((c) => cellText(row[c]))));
  return ok({ text: lines.join("\r\n"), ragged, nested, collided: state.collided });
}
