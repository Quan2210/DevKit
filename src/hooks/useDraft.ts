import { useEffect, useState } from "react";
import { MAX_DRAFT_CHARS, draftKey, type DraftId } from "../lib/drafts";
import { STORAGE_KEYS, storage } from "../lib/storage";
import { parseBoolean, parseString, useStoredValue } from "./useStoredValue";
import { useIsClient } from "./useIsClient";

/**
 * Remembers one editor's text on this device, only while the "Nhớ nội dung đang làm dở" setting is on.
 * With it off (the default) this reads and writes nothing. The saved text is restored once, on the first
 * client render (hydration-safe), and later changes are written after a pause. Text above the cap, or
 * empty text, removes the stored copy instead. `setText` must be the tool's own state setter.
 */
export function useDraft(id: DraftId | null, text: string, setText: (next: string) => void): void {
  const client = useIsClient();
  const [enabled] = useStoredValue(STORAGE_KEYS.draftEnabled, parseBoolean, false);
  const [restored, setRestored] = useState(false);

  if (client && !restored) {
    setRestored(true);
    if (id !== null && storage.read(STORAGE_KEYS.draftEnabled, parseBoolean, false)) {
      const saved = storage.read(draftKey(id), parseString, "");
      if (saved !== "") setText(saved);
    }
  }

  useEffect(() => {
    if (id === null || !client || !restored || !enabled) return undefined;
    const timer = setTimeout(() => {
      if (text === "" || text.length > MAX_DRAFT_CHARS) storage.remove(draftKey(id));
      else storage.write(draftKey(id), text);
    }, 500);
    return () => clearTimeout(timer);
  }, [client, restored, enabled, id, text]);
}
