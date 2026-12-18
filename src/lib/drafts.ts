import { DRAFT_KEY_PREFIX, STORAGE_KEYS, storage, type StorageKey } from "./storage";

/**
 * Tools whose editor text may be remembered between visits, and only when the user turned the setting
 * on. This is an allow-list: JWT, Password, Hash and every other secret-like tool are absent on
 * purpose, and `useDraft` takes only these ids, so a new tool stores nothing until it is added here.
 * Markdown keeps its own draft switch (`mdDraft`); clearing drafts removes that copy too.
 */
export const DRAFT_TOOLS = [
  "json",
  "xml",
  "html-preview",
  "text-compare",
  "text-compare:modified",
  "regex",
  "case-converter",
  "list-utilities",
  "string-escape",
  "data-converter",
  "url-encoder",
  "base64",
] as const;

export type DraftId = (typeof DRAFT_TOOLS)[number];

/** Per tool cap on remembered characters (about 200 KB of text); a longer text is simply not stored. */
export const MAX_DRAFT_CHARS = 200_000;

export const draftKey = (id: DraftId): StorageKey => `${DRAFT_KEY_PREFIX}${id}`;

export const isDraftTool = (id: string): id is DraftId =>
  (DRAFT_TOOLS as ReadonlyArray<string>).includes(id);

/** Forget every stored draft (and the Markdown one). The on/off setting itself is not touched. */
export function clearAllDrafts(): void {
  for (const id of DRAFT_TOOLS) storage.remove(draftKey(id));
  storage.remove(STORAGE_KEYS.mdDraft);
}
