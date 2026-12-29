import { resolvePath } from "../../lib/io/fileSet";

/**
 * Embeds the relative images, stylesheets and fonts of a page from the opened files, as `data:` URLs
 * and `<style>` elements, so the sandboxed preview can show them without any request.
 */

export const MAX_ASSET_BYTES = 10 * 1024 * 1024;
const MAX_IMPORT_DEPTH = 5;

const MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  avif: "image/avif",
  ico: "image/x-icon",
  bmp: "image/bmp",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
  webm: "video/webm",
};

export type Assets = ReadonlyMap<string, File>;

interface Budget {
  used: number;
  missing: Set<string>;
  tooBig: Set<string>;
  /** Files the browser refused to read, e.g. changed on disk since they were picked. */
  failed: Set<string>;
}

const newBudget = (): Budget => ({
  used: 0,
  missing: new Set(),
  tooBig: new Set(),
  failed: new Set(),
});

function take(assets: Assets, path: string, budget: Budget): File | null {
  const file = assets.get(path);
  if (!file) {
    budget.missing.add(path);
    return null;
  }
  if (budget.used + file.size > MAX_ASSET_BYTES) {
    budget.tooBig.add(path);
    return null;
  }
  budget.used += file.size;
  return file;
}

// Typing rebuilds the preview; an unchanged file is encoded once.
const encoded = new WeakMap<File, Promise<string>>();

async function encode(file: File, path: string): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  const extension = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  return `data:${MIME[extension] ?? "application/octet-stream"};base64,${btoa(binary)}`;
}

function toDataUrl(file: File, path: string): Promise<string> {
  let url = encoded.get(file);
  if (!url) {
    url = encode(file, path);
    encoded.set(file, url);
    url.catch(() => encoded.delete(file));
  }
  return url;
}

/** The data URL for a reference, or null when it is not a relative one or cannot be embedded. */
async function embed(
  from: string,
  ref: string,
  assets: Assets,
  budget: Budget,
): Promise<string | null> {
  const path = resolvePath(from, ref);
  if (path === null) return null;
  const file = take(assets, path, budget);
  if (!file) return null;
  // One unreadable file must not take the rest of the page with it.
  return toDataUrl(file, path).catch(() => {
    budget.failed.add(path);
    return null;
  });
}

async function readCss(file: File, path: string, budget: Budget): Promise<string | null> {
  return file.text().catch(() => {
    budget.failed.add(path);
    return null;
  });
}

/** What an `@import` condition wraps the imported rules in. */
function wrapImported(css: string, condition: string): string {
  let rest = condition.trim();
  const wrappers: string[] = [];
  const layer = /^layer(?:\(\s*([^)]*?)\s*\))?/i.exec(rest);
  if (layer) {
    wrappers.push(`@layer ${layer[1] ?? ""}`);
    rest = rest.slice(layer[0].length).trim();
  }
  const supports = /^supports\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)/i.exec(rest);
  if (supports) {
    wrappers.push(`@supports (${supports[1]})`);
    rest = rest.slice(supports[0].length).trim();
  }
  if (rest) wrappers.push(`@media ${rest}`);
  return wrappers.reduceRight((inner, rule) => `${rule} {\n${inner}\n}`, css);
}

async function replaceAsync(
  text: string,
  pattern: RegExp,
  replace: (match: RegExpMatchArray) => Promise<string>,
): Promise<string> {
  let out = "";
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    out += text.slice(last, match.index) + (await replace(match));
    last = match.index + match[0].length;
  }
  return out + text.slice(last);
}

/** A quoted or bare reference; quoted names may hold spaces and parentheses. */
const REF = String.raw`(?:"([^"]*)"|'([^']*)'|([^"')\s;]+))`;
/**
 * A comment (left alone), `@import` (with its conditions) or `url()`. One pass, so inlined CSS is
 * never resolved again.
 */
const CSS_REF = new RegExp(
  String.raw`\/\*[\s\S]*?\*\/|@import\s+(?:url\(\s*)?${REF}\s*\)?\s*([^;]*);|url\(\s*${REF}\s*\)`,
  "gi",
);

async function inlineCss(
  css: string,
  from: string,
  assets: Assets,
  budget: Budget,
  depth = 0,
): Promise<string> {
  return replaceAsync(css, CSS_REF, async (match) => {
    const [whole, i1, i2, i3, media = "", u1, u2, u3] = match;
    if (whole.startsWith("/*")) return whole;
    const imported = i1 ?? i2 ?? i3;
    if (imported === undefined) {
      const url = await embed(from, u1 ?? u2 ?? u3 ?? "", assets, budget);
      return url ? `url("${url}")` : whole;
    }
    const path = resolvePath(from, imported);
    if (path === null || depth >= MAX_IMPORT_DEPTH) return whole;
    const file = take(assets, path, budget);
    if (!file) return "";
    const text = await readCss(file, path, budget);
    if (text === null) return "";
    return wrapImported(await inlineCss(text, path, assets, budget, depth + 1), media);
  });
}

export interface InlinedPage {
  html: string;
  /** Referenced files that are not among the opened ones. */
  missing: number;
  /** Referenced files left out because of the size budget. */
  tooBig: number;
  /** Referenced files that could not be read. */
  failed: number;
}

export async function inlineHtmlAssets(
  html: string,
  from: string,
  assets: Assets,
): Promise<InlinedPage> {
  const budget = newBudget();
  // A DOMParser document is inert: nothing in it runs or loads.
  const page = new DOMParser().parseFromString(html, "text/html");
  let changed = false;
  /** Styles made from linked files: already resolved against their own folder. */
  const linked = new Set<Element>();

  for (const node of page.querySelectorAll("img[src]")) {
    const url = await embed(from, node.getAttribute("src")!, assets, budget);
    if (!url) continue;
    node.setAttribute("src", url);
    node.removeAttribute("srcset");
    // Inside <picture> a <source> would win over the embedded image, and it cannot load.
    if (node.parentElement?.tagName === "PICTURE") {
      node.parentElement.querySelectorAll(":scope > source").forEach((other) => other.remove());
    }
    changed = true;
  }

  for (const link of page.querySelectorAll('link[rel~="stylesheet" i][href]')) {
    const path = resolvePath(from, link.getAttribute("href")!);
    if (path === null) continue;
    const file = take(assets, path, budget);
    if (!file) continue;
    const source = await readCss(file, path, budget);
    if (source === null) continue;
    const style = page.createElement("style");
    const media = link.getAttribute("media");
    if (media) style.setAttribute("media", media);
    const css = await inlineCss(source, path, assets, budget);
    style.textContent = css.replace(/<\/style/gi, "<\\/style");
    link.replaceWith(style);
    linked.add(style);
    changed = true;
  }

  for (const style of page.querySelectorAll("style")) {
    if (linked.has(style)) continue;
    const css = style.textContent ?? "";
    const next = await inlineCss(css, from, assets, budget);
    if (next === css) continue;
    style.textContent = next;
    changed = true;
  }

  for (const node of page.querySelectorAll('[style*="url("]')) {
    const css = node.getAttribute("style")!;
    const next = await inlineCss(css, from, assets, budget);
    if (next === css) continue;
    node.setAttribute("style", next);
    changed = true;
  }

  // Serialising only: the result goes into the sandboxed iframe, never into this document.
  // eslint-disable-next-line no-restricted-properties
  const output = changed ? page.documentElement.outerHTML : html;
  return {
    html: output,
    missing: budget.missing.size,
    tooBig: budget.tooBig.size,
    failed: budget.failed.size,
  };
}

/** Markdown images: a map from the `src` as written in the rendered page to its data URL. */
export async function loadImages(
  refs: readonly string[],
  from: string,
  assets: Assets,
): Promise<{
  images: Record<string, string>;
  missing: number;
  tooBig: number;
  failed: number;
}> {
  const budget = newBudget();
  const images: Record<string, string> = {};
  for (const ref of refs) {
    const url = await embed(from, ref, assets, budget);
    if (url) images[ref] = url;
  }
  return {
    images,
    missing: budget.missing.size,
    tooBig: budget.tooBig.size,
    failed: budget.failed.size,
  };
}
