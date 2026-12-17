import { DEFAULT_LOCALE, translate, type MessageKey } from "../../../i18n";
import { fail, ok, type Result, type ToolError } from "../../../lib/result";

export type UrlEncodeKind = "component" | "url" | "form";
export type UrlMode = "encode" | "decode";

const failure = (key: MessageKey, extra: Partial<ToolError> = {}) =>
  fail<ToolError>({ kind: "validation", message: translate(DEFAULT_LOCALE, key), ...extra });

/** 1-based line and column of a UTF-16 index. */
export function positionAt(text: string, index: number): { line: number; column: number } {
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < index; i += 1) {
    if (text[i] === "\n") {
      line += 1;
      lineStart = i + 1;
    }
  }
  return { line, column: index - lineStart + 1 };
}

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

/** `encodeURIComponent`-style escaping per kind; `form` also turns spaces into `+`. */
export function encodeUrlText(text: string, kind: UrlEncodeKind): Result<string, ToolError> {
  const lone = LONE_SURROGATE.exec(text);
  if (lone) return failure("url.errSurrogate", { position: positionAt(text, lone.index) });
  if (kind === "url") return ok(encodeURI(text));
  if (kind === "component") return ok(encodeURIComponent(text));
  // The form serializer of the URL standard: space → "+", leaves * - . _ alone, escapes the rest.
  return ok(new URLSearchParams([["", text]]).toString().slice(1)); // drop the leading "="
}

const HEX = /^[0-9a-fA-F]{2}$/;

/**
 * Decode percent-escapes. A `%` that is not followed by two hex digits, or a run of escapes that is
 * not valid UTF-8, is reported with its position instead of throwing.
 */
export function decodeUrlText(text: string, kind: UrlEncodeKind): Result<string, ToolError> {
  const source = kind === "form" ? text.replace(/\+/g, " ") : text;
  for (let i = 0; i < source.length; i += 1) {
    if (source[i] === "%" && !HEX.test(source.slice(i + 1, i + 3))) {
      return failure("url.errPercent", { position: positionAt(text, i) });
    }
  }
  // Decode each run of escapes alone so a bad run can be located.
  const decodeRun = kind === "url" ? decodeURI : decodeURIComponent;
  let output = "";
  let last = 0;
  const runs = /(?:%[0-9a-fA-F]{2})+/g;
  for (let match = runs.exec(source); match; match = runs.exec(source)) {
    output += source.slice(last, match.index);
    try {
      output += decodeRun(match[0]);
    } catch {
      return failure("url.errUtf8", { position: positionAt(text, match.index) });
    }
    last = match.index + match[0].length;
  }
  return ok(output + source.slice(last));
}

/** Text that still contains `%25` + two hex digits: decoding once leaves another escape behind. */
export function looksDoubleEncoded(text: string): boolean {
  return /%25[0-9a-fA-F]{2}/.test(text);
}

export function convertUrlText(
  text: string,
  mode: UrlMode,
  kind: UrlEncodeKind,
): Result<string, ToolError> {
  return mode === "encode" ? encodeUrlText(text, kind) : decodeUrlText(text, kind);
}

export interface UrlParts {
  href: string;
  /** Without the colon: `https`. */
  scheme: string;
  username: string;
  password: string;
  hostname: string;
  port: string;
  pathname: string;
  /** The path with its percent-escapes decoded; the raw text when it is not valid UTF-8. */
  pathnameDecoded: string;
  hash: string;
  /** The fragment, decoded the same way. */
  hashDecoded: string;
  /** Keys written without an equals sign (`?flag&a=1`): they are rebuilt as `flag`, not `flag=`. */
  bareKeys: string[];
  /** Query parameters in order; a repeated key appears once per occurrence. */
  params: Array<[string, string]>;
}

/** Decode percent-escapes for display only; text that is not valid UTF-8 stays as typed. */
function decodeForDisplay(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Keys of the query segments that have no `=`, decoded the way URLSearchParams decodes them. */
function bareKeysOf(search: string): string[] {
  const keys: string[] = [];
  for (const segment of search.replace(/^\?/, "").split("&")) {
    if (segment === "" || segment.includes("=")) continue;
    const [key] = [...new URLSearchParams(segment).keys()];
    if (key !== undefined) keys.push(key);
  }
  return keys;
}

/**
 * Split an absolute URL. The URL is only read as text: nothing here ever fetches or navigates to it.
 */
export function parseUrl(text: string): Result<UrlParts, ToolError> {
  const trimmed = text.trim();
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    // `new URL` throws for relative input too; a leading scheme tells the two apart.
    return /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
      ? failure("url.errParse")
      : failure("url.errRelative");
  }
  return ok({
    href: url.href,
    scheme: url.protocol.replace(/:$/, ""),
    username: url.username,
    password: url.password,
    hostname: url.hostname,
    port: url.port,
    pathname: url.pathname,
    pathnameDecoded: decodeForDisplay(url.pathname),
    hash: url.hash.replace(/^#/, ""),
    hashDecoded: decodeForDisplay(url.hash.replace(/^#/, "")),
    bareKeys: bareKeysOf(url.search),
    params: [...url.searchParams.entries()],
  });
}

/** Rebuild the URL with other query parameters; each key and value is escaped as a component. */
export function withParams(
  parts: UrlParts,
  params: ReadonlyArray<readonly [string, string]>,
): string {
  const url = new URL(parts.href);
  url.search = "";
  const query = params
    .filter(([key, value]) => key !== "" || value !== "")
    .map(([key, value]) =>
      value === "" && parts.bareKeys.includes(key)
        ? encodeURIComponent(key)
        : `${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
    )
    .join("&");
  if (query !== "") url.search = query;
  return url.href;
}
