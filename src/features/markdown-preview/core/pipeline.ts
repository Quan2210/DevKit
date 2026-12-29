import rehypeSanitize from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { rehypeHighlight } from "./highlight";
import { DEFAULT_LOCALE, translate } from "../../../i18n";
import {
  rehypeHeadings,
  rehypeImagePolicy,
  rehypeLinkPolicy,
  rehypeNormalizeSchemes,
  rehypeTaskLabels,
  remarkCountRawHtml,
  remarkEmojiMath,
  type HeadingEntry,
} from "./plugins";
import { sanitizeSchema } from "./sanitize-schema";

export interface RenderOptions {
  /** Let http(s) images load (each one makes a request). Off by default for privacy. */
  allowExternalImages?: boolean;
  /** Data URLs for relative image sources (files the user opened). */
  localImages?: Record<string, string>;
}

export interface RenderResult {
  /** Sanitized HTML, safe to display and to export. */
  html: string;
  headings: HeadingEntry[];
  /** True when the source contained raw HTML, which is never rendered. */
  droppedHtml: boolean;
  /** Relative image sources in the document; absent when there are none. */
  localRefs?: string[];
}

/**
 * Markdown to safe HTML (docs/03 §3.4). Order matters:
 *   parse (CommonMark + GFM) -> to HTML tree (raw HTML is dropped here) -> sanitize ->
 *   link and image policies -> highlight code -> heading ids -> stringify.
 * Everything after `sanitize` only adds data this module generates itself.
 * Pure and DOM-free so it also runs in a Web Worker.
 */
export async function renderMarkdown(
  source: string,
  { allowExternalImages = false, localImages }: RenderOptions = {},
): Promise<RenderResult> {
  const counts = { rawHtml: 0 };
  const state = { headings: [] as HeadingEntry[] };
  const localRefs = new Set<string>();

  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkCountRawHtml, counts)
    .use(remarkEmojiMath)
    // remark-rehype prefixes footnote ids and the `#` links that point to them with `user-content-`;
    // the sanitizer must not add a second prefix to the ids only (see sanitize-schema.ts).
    .use(remarkRehype, {
      footnoteLabel: translate(DEFAULT_LOCALE, "markdown.footnoteLabel"),
      footnoteBackLabel: (index: number) =>
        translate(DEFAULT_LOCALE, "markdown.footnoteBack", { index: index + 1 }),
    })
    .use(rehypeNormalizeSchemes)
    .use(rehypeSanitize, sanitizeSchema)
    .use(rehypeLinkPolicy)
    .use(rehypeTaskLabels)
    .use(rehypeImagePolicy, { allowExternalImages, localImages, localRefs })
    .use(rehypeHighlight)
    .use(rehypeHeadings, state)
    .use(rehypeStringify)
    .process(source);

  return {
    html: String(file),
    headings: state.headings,
    droppedHtml: counts.rawHtml > 0,
    ...(localRefs.size > 0 ? { localRefs: [...localRefs] } : {}),
  };
}
