import { useCallback } from "react";
import { STORAGE_KEYS } from "../lib/storage";
import { parseString, useStoredValue } from "./useStoredValue";

export const MAX_RECENT_TOOLS = 5;

/** Tool ids are lowercase words with dashes; anything else in storage is dropped. */
const ID = /^[a-z0-9][a-z0-9-]{0,40}$/;

/** The stored value is a comma-separated list of tool ids, newest first. Never any content. */
export function parseRecent(raw: string): string[] {
  const seen = new Set<string>();
  for (const id of raw.split(",")) if (ID.test(id)) seen.add(id);
  return [...seen].slice(0, MAX_RECENT_TOOLS);
}

/** `id` moved to the front of `current`, capped at MAX_RECENT_TOOLS. */
export function withVisit(current: ReadonlyArray<string>, id: string): string[] {
  return [id, ...current.filter((entry) => entry !== id)].slice(0, MAX_RECENT_TOOLS);
}

/** The last tools opened on this device (ids only, localStorage), with a way to forget them. */
export function useRecentTools(): {
  recent: string[];
  visit: (id: string) => void;
  clear: () => void;
} {
  const [raw, setRaw, remove] = useStoredValue(STORAGE_KEYS.recentTools, parseString, "");
  const recent = parseRecent(raw);
  const visit = useCallback(
    (id: string) => {
      if (!ID.test(id)) return;
      const next = withVisit(parseRecent(raw), id).join(",");
      if (next !== raw) setRaw(next);
    },
    [raw, setRaw],
  );
  return { recent, visit, clear: remove };
}
