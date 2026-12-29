import type { Element, Root as HastRoot } from "hast";
import type { Root as MdastRoot } from "mdast";
import GithubSlugger from "github-slugger";
import { toString } from "hast-util-to-string";
import { visit } from "unist-util-visit";
import { DEFAULT_LOCALE, translate } from "../../../i18n";
import { replaceEmoji } from "./emoji";
import { splitMath } from "./math";

export interface HeadingEntry {
  depth: number;
  id: string;
  text: string;
}

/** Counts raw HTML in the source. remark-rehype then drops those nodes, so nothing raw reaches the output. */
export function remarkCountRawHtml(state: { rawHtml: number }) {
  return (tree: MdastRoot) => {
    visit(tree, "html", () => {
      state.rawHtml += 1;
    });
  };
}

const SCHEME = /^(\s*)([a-z][a-z0-9+.-]*)(:)/i;

/**
 * URL schemes are case-insensitive, but the sanitizer matches them literally, so `HTTP://x` would lose
 * its link. Lower-case the scheme first. This can only make a URL stricter, never more permissive:
 * `JAVASCRIPT:` becomes `javascript:` and is then removed like any other.
 */
export function rehypeNormalizeSchemes() {
  return (tree: HastRoot) => {
    visit(tree, "element", (node: Element) => {
      for (const name of ["href", "src"]) {
        const value = node.properties?.[name];
        if (typeof value === "string" && SCHEME.test(value)) {
          node.properties[name] = value.replace(
            SCHEME,
            (_m, space, scheme, colon) => space + scheme.toLowerCase() + colon,
          );
        }
      }
    });
  };
}

/** Links that leave the site open in a new tab without giving the target a handle on this page. */
export function rehypeLinkPolicy() {
  return (tree: HastRoot) => {
    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "a") return;
      const href = String(node.properties?.href ?? "");
      if (/^https?:\/\//i.test(href) || href.startsWith("//")) {
        node.properties = {
          ...node.properties,
          target: "_blank",
          rel: ["noopener", "noreferrer"],
        };
      }
    });
  };
}

const DATA_IMAGE = /^data:image\/(?:png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]*$/i;

/**
 * Privacy (PRD 3.10, SD-7): an image whose source is not an inline raster image is replaced by a
 * placeholder that has no `src` at all, so the browser cannot make a request. External images only
 * keep their source when the user explicitly opts in, and then without a referrer.
 */
export function rehypeImagePolicy(options: {
  allowExternalImages: boolean;
  /** Images of the opened files, by the `src` as written; only inline raster data is accepted. */
  localImages?: Record<string, string>;
  /** Collects the relative sources seen, so the caller can load them. */
  localRefs?: Set<string>;
}) {
  return (tree: HastRoot) => {
    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "img") return;
      const src = String(node.properties?.src ?? "");
      const alt = String(node.properties?.alt ?? "").trim();

      if (DATA_IMAGE.test(src)) return;

      if (src !== "" && !src.startsWith("//") && !/^[a-z][a-z0-9+.-]*:/i.test(src)) {
        options.localRefs?.add(src);
        const local =
          options.localImages && Object.hasOwn(options.localImages, src)
            ? options.localImages[src]!
            : "";
        if (DATA_IMAGE.test(local)) {
          node.properties = { ...node.properties, src: local };
          return;
        }
      }

      const external = /^https?:\/\//i.test(src) || src.startsWith("//");
      if (external && options.allowExternalImages) {
        node.properties = {
          ...node.properties,
          src: src.startsWith("//") ? `https:${src}` : src,
          referrerPolicy: "no-referrer",
          loading: "lazy",
        };
        return;
      }

      const label = alt
        ? translate(DEFAULT_LOCALE, "markdown.imageBlocked", { alt })
        : translate(DEFAULT_LOCALE, "markdown.imageBlockedNoAlt");
      node.tagName = "span";
      node.properties = { className: ["md-blocked-image"], role: "img", ariaLabel: label };
      node.children = [{ type: "text", value: label }];
    });
  };
}

/** A disabled task-list checkbox has no label of its own; name it after the item text (generated, so safe). */
export function rehypeTaskLabels() {
  return (tree: HastRoot) => {
    visit(tree, "element", (node: Element) => {
      if (node.tagName !== "li") return;
      const box = node.children.find(
        (child): child is Element =>
          child.type === "element" &&
          child.tagName === "input" &&
          child.properties?.type === "checkbox",
      );
      if (!box) return;
      const text = node.children
        .filter(
          (child) =>
            child !== box && !(child.type === "element" && /^(ul|ol)$/.test(child.tagName)),
        )
        .map((child) => toString(child as Element))
        .join("")
        .trim();
      if (text) box.properties = { ...box.properties, ariaLabel: text };
    });
  };
}

/** Heading ids are generated here after sanitizing (safe by construction) with an `md-` prefix, and collected for the TOC. */
export function rehypeHeadings(state: { headings: HeadingEntry[] }) {
  return (tree: HastRoot) => {
    const slugger = new GithubSlugger();
    visit(tree, "element", (node: Element) => {
      const match = /^h([1-6])$/.exec(node.tagName);
      if (!match) return;
      // The footnote section heading keeps its own id (aria-describedby points at it) and is not a TOC entry.
      if (node.properties?.id === "footnote-label") return;
      const text = toString(node);
      const id = `md-${slugger.slug(text || "section")}`; // slug() de-duplicates, including the fallback
      node.properties = { ...node.properties, id };
      state.headings.push({ depth: Number(match[1]), id, text });
    });
  };
}

/**
 * Emoji shortcodes (`:smile:`) and simple `$math$` / `$$math$$` in running text. Code spans and code blocks
 * are separate node types, so they are never touched. Output is plain text inside a generated `<span>`.
 */
export function remarkEmojiMath() {
  return (tree: MdastRoot) => {
    visit(tree, "text", (node, index, parent) => {
      if (!parent || index === undefined) return;
      const segments = splitMath(replaceEmojiOutsideMath(node.value));
      if (segments.length === 1 && segments[0]!.kind === "text") {
        node.value = segments[0]!.value;
        return;
      }
      const replacement = segments.map((segment) =>
        segment.kind === "text"
          ? ({ type: "text", value: segment.value } as const)
          : ({
              type: "mathSpan",
              data: {
                hName: "span",
                hProperties: {
                  className: [segment.kind === "block" ? "md-math-block" : "md-math"],
                },
                hChildren: [{ type: "text", value: segment.value }],
              },
            } as never),
      );
      parent.children.splice(index, 1, ...replacement);
      return index + replacement.length;
    });
  };
}

/** Emoji replacement must not rewrite text inside `$...$`, so it runs on the non-math parts only. */
function replaceEmojiOutsideMath(text: string): string {
  if (!text.includes(":")) return text;
  if (!text.includes("$")) return replaceEmoji(text);
  return text
    .split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g)
    .map((part, i) => (i % 2 === 1 ? part : replaceEmoji(part)))
    .join("");
}
