/**
 * Builds the document shown in the sandboxed preview iframe (docs/design/html-preview-spec.md §4).
 * Pure functions only: user HTML is untrusted, so the policy lives here and is unit-tested.
 */

/** Blocks every request that leaves the browser; only inline styles and embedded (data:/blob:) media load. */
const LOCAL_POLICY = [
  "default-src 'none'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "media-src data: blob:",
].join("; ");

/** Opt-in: stylesheets, images, fonts and media may come from https. Scripts, frames and fetch stay blocked. */
const EXTERNAL_POLICY = [
  "default-src 'none'",
  "style-src 'unsafe-inline' https:",
  "img-src data: blob: https:",
  "font-src data: https:",
  "media-src data: blob: https:",
].join("; ");

export function frameCsp(allowExternal: boolean): string {
  return allowExternal ? EXTERNAL_POLICY : LOCAL_POLICY;
}

const DOCTYPE = /^\s*(?:<!--[\s\S]*?-->\s*)*<!doctype[^>]*>/i;

/**
 * `<!doctype html>` + the CSP meta + the user's HTML. The user's own doctype is dropped so the meta sits
 * in `<head>` and the page never falls into quirks mode. A second CSP meta from the user can only add
 * restrictions (policies intersect), never lift ours.
 */
export function buildSrcDoc(html: string, allowExternal: boolean): string {
  const body = html.replace(DOCTYPE, "");
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="${frameCsp(allowExternal)}">${body}`;
}

/** True when the input has a script tag, which the preview will not run. */
export function hasScript(html: string): boolean {
  return /<script[\s>/]/i.test(html);
}

const EXTERNAL_URL = String.raw`(?:https?:)?\/\/`;
const EXTERNAL_ATTR = new RegExp(
  String.raw`<(?:img|source|video|audio|image|input)\b[^>]*?\b(?:src|srcset|poster|href|xlink:href)\s*=\s*["']?\s*${EXTERNAL_URL}`,
  "gi",
);
const EXTERNAL_STYLESHEET = new RegExp(
  String.raw`<link\b[^>]*?\bhref\s*=\s*["']?\s*${EXTERNAL_URL}`,
  "gi",
);
const EXTERNAL_CSS_URL = new RegExp(String.raw`url\(\s*["']?\s*${EXTERNAL_URL}`, "gi");

/** How many external (http/https or protocol-relative) resources the HTML refers to; they stay blocked until the user opts in. */
export function countExternalResources(html: string): number {
  return [EXTERNAL_ATTR, EXTERNAL_STYLESHEET, EXTERNAL_CSS_URL].reduce(
    (total, re) => total + (html.match(re)?.length ?? 0),
    0,
  );
}

/** Width the page is laid out at when "Máy tính" is chosen, so desktop media queries apply in a narrow pane. */
export const DESKTOP_VIRTUAL_WIDTH = 1280;

/** Scale that fits the virtual desktop width into the pane; 1 when the pane is already wide enough. */
export function desktopScale(paneWidth: number): number {
  if (!(paneWidth > 0)) return 1;
  return Math.min(1, paneWidth / DESKTOP_VIRTUAL_WIDTH);
}
